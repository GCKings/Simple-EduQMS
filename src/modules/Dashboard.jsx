import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  AlertCircle,
  Clock,
  FileText,
  Target,
  Users,
  Activity,
  TrendingDown,
  LayoutDashboard,
  FileCheck,
  CheckSquare,
  AlertTriangle,
  Zap,
  Shield,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Layout,
  Image,
  ExternalLink,
  GraduationCap
} from 'lucide-react';
import Modal from '../components/Modal';

// --- Sparkline Mini Chart ---
const SparkLine = ({ history = [], direction = 'up' }) => {
    const normalizedHistory = asArray(history);
    if (normalizedHistory.length < 2) {
        return <span style={{ fontSize: '0.65rem', color: 'var(--color-text-dim)', fontStyle: 'italic' }}>Sin historial</span>;
    }
    const values = normalizedHistory.map(h => asNumber(h?.value)).filter(v => Number.isFinite(v));
    if (values.length < 2) {
        return <span style={{ fontSize: '0.65rem', color: 'var(--color-text-dim)', fontStyle: 'italic' }}>Sin historial</span>;
    }
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;
    const W = 80, H = 24, pad = 2;
    const pts = values.map((v, i) => {
        const x = pad + (i / (values.length - 1)) * (W - pad * 2);
        const y = H - pad - ((v - min) / range) * (H - pad * 2);
        return `${x},${y}`;
    }).join(' ');
    const last = values[values.length - 1];
    const prev = values[values.length - 2];
    const rising = last > prev;
    const goodColor = direction === 'up'
        ? (rising ? '#34C759' : '#FF3B30')
        : (rising ? '#FF3B30' : '#34C759');
    return (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ overflow: 'visible', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.1))' }}>
            <polyline fill="none" stroke={goodColor} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={pts} style={{ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.2))' }} />
            <circle cx={pad + (values.length - 1) / (values.length - 1) * (W - pad * 2)} cy={H - pad - ((values[values.length - 1] - min) / range) * (H - pad * 2)} r="3.5" fill={goodColor} style={{ filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.3))' }} />
        </svg>
    );
};

// --- Performance Circle Component ---
const PerformanceCircle = ({ percentage, size = 50, strokeWidth = 4, color = '#007AFF' }) => {
    const radius = (size - strokeWidth) / 2;
    const circumference = radius * 2 * Math.PI;
    const strokeDasharray = circumference;
    const strokeDashoffset = circumference - (percentage / 100) * circumference;

    return (
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ overflow: 'visible' }}>
            {/* Background circle */}
            <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke="rgba(0,0,0,0.05)"
                strokeWidth={strokeWidth}
                style={{ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.1))' }}
            />
            {/* Progress circle */}
            <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={color}
                strokeWidth={strokeWidth}
                strokeDasharray={strokeDasharray}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
                style={{
                    transition: 'stroke-dashoffset 0.5s ease-in-out',
                    filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.15))'
                }}
            />
            {/* Center dot for better visual */}
            <circle
                cx={size / 2}
                cy={size / 2}
                r="2"
                fill={color}
                style={{ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.2))' }}
            />
        </svg>
    );
};

import { useAuth } from '../context/AuthContext';

const asArray = (value) => {
    if (Array.isArray(value)) return value;
    if (typeof value === 'string') {
        try {
            const parsed = JSON.parse(value);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }
    return [];
};

const asNumber = (value) => {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 0;
};

const safePercentage = (current, target, direction = 'up') => {
    const currentValue = asNumber(current);
    const targetValue = asNumber(target);

    if (targetValue <= 0) return 0;

    if (direction === 'down') {
        if (currentValue <= targetValue) return 100;
        if (currentValue <= 0) return 0;
        return Math.max(0, Math.round((targetValue / currentValue) * 100));
    }

    return Math.min(100, Math.round((currentValue / targetValue) * 100));
};

const fetchJson = async (url) => {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`${url} -> ${response.status}`);
    }
    return response.json();
};

const Dashboard = () => {
  const { user } = useAuth();
  const [assetPreview, setAssetPreview] = useState({ isOpen: false, title: '', image: '' });
  const [showStrategic, setShowStrategic] = useState(true);
  const [showOperational, setShowOperational] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState({
    center: { name: '', code: '' },
    objectives: [],
    strategicIndicators: [],
    risks: [],
    improvements: [],
    docs: [],
    allIndicators: [],
    trainingStats: { totalHours: 0, totalCourses: 0 },
    qualityIndex: 0,
    operScore: 0,
    strategicPerf: 0,
    stats: {
      criticalRisks: 0,
      activeImprovements: 0,
      validDocs: 0,
      totalObjectives: 0,
      totalIndicators: 0,
      totalStrategicIndicators: 0
    }
  });

  useEffect(() => {
    const fetchAllData = async () => {
      try {
        setError('');
        const results = await Promise.allSettled([
          fetchJson('/api/settings'),
          fetchJson('/api/strategy/objectives'),
          fetchJson('/api/strategy/quality-indicators'),
          fetchJson('/api/risks'),
          fetchJson('/api/improvements'),
          fetchJson('/api/docs'),
          fetchJson('/api/processes'),
          fetchJson('/api/personnel/training-stats')
        ]);

        const [
          settingsResult,
          objResult,
          stratIndResult,
          riskResult,
          impResult,
          docsResult,
          procResult,
          trainingResult
        ] = results;

        const settings = settingsResult.status === 'fulfilled' ? (settingsResult.value || {}) : {};
        const objectives = objResult.status === 'fulfilled' ? asArray(objResult.value) : [];
        const strategicIndicators = stratIndResult.status === 'fulfilled' ? asArray(stratIndResult.value) : [];
        const risks = riskResult.status === 'fulfilled' ? asArray(riskResult.value) : [];
        const improvements = impResult.status === 'fulfilled' ? asArray(impResult.value) : [];
        const docs = docsResult.status === 'fulfilled' ? asArray(docsResult.value) : [];
        const processes = procResult.status === 'fulfilled' ? asArray(procResult.value) : [];
        const training = trainingResult.status === 'fulfilled' ? asArray(trainingResult.value) : [];

        // Collect all indicators from all processes
        let allIndicators = [];
        if (processes.length > 0) {
          processes.forEach(p => {
            const indicators = asArray(p.indicators);
            if (indicators.length > 0) {
                indicators.forEach(ind => {
                    allIndicators.push({ ...ind, history: asArray(ind.history), processName: p.name });
                });
            }
          });
        }

        // Calculate Global Quality Index (Average of Objective Progress)
        const totalObjProgress = objectives && objectives.length > 0
          ? objectives.reduce((acc, obj) => acc + asNumber(obj.progress), 0)
          : 0;
        const qualityIndex = objectives && objectives.length > 0
          ? Math.round(totalObjProgress / objectives.length)
          : 0;

        // Calculate Strategic Indicators Performance
        const strategicPerf = strategicIndicators && strategicIndicators.length > 0
          ? strategicIndicators.map(ind => {
              return safePercentage(ind.current_value, ind.target, ind.direction);
            })
          : [];
        const avgStrategicPerf = strategicPerf.length > 0 ? Math.round(strategicPerf.reduce((a, b) => a + b, 0) / strategicPerf.length) : 0;

        const processPerf = allIndicators.length > 0
          ? allIndicators.map(ind => safePercentage(ind.current, ind.target, ind.direction))
          : [];
        const operationalScore = processPerf.length > 0 ? Math.round(processPerf.reduce((a, b) => a + b, 0) / processPerf.length) : 0;

        // Calculate Unified Global Index (Average of Strategy and Operations)
        const globalIndex = Math.round((qualityIndex + operationalScore) / 2);

        setData({
          center: {
            name: settings.name || 'Centro Educativo',
            code: settings.code || settings.rnc || 'S/C',
            organigramImage: settings.organigram_image || '',
            processMapImage: settings.process_map_image || ''
          },
          operScore: operationalScore,
          objectives: objectives || [],
          strategicIndicators: strategicIndicators || [],
          risks: risks || [],
          improvements: improvements || [],
          docs: docs || [],
          allIndicators,
          trainingStats: {
            totalHours: training ? training.reduce((sum, p) => sum + asNumber(p.total_hours), 0) : 0,
            totalCourses: training ? training.reduce((sum, p) => sum + asNumber(p.total_courses), 0) : 0
          },
          qualityIndex: globalIndex,
          strategicPerf: avgStrategicPerf,
          stats: {
            criticalRisks: risks ? risks.filter(r => (asNumber(r.prob) * asNumber(r.impact)) >= 15).length : 0,
            activeImprovements: improvements ? improvements.filter(i => i.status !== 'Finalizada' && i.status !== 'Finalizado').length : 0,
            validDocs: docs ? docs.filter(d => d.status === 'Vigente').length : 0,
            totalObjectives: objectives ? objectives.length : 0,
            totalIndicators: allIndicators.length,
            totalStrategicIndicators: strategicIndicators ? strategicIndicators.length : 0
          }
        });

        if (results.some(result => result.status === 'rejected')) {
          setError('Algunos indicadores no pudieron cargarse, pero el panel sigue disponible.');
        }
      } catch (error) {
        console.error('Error fetching dashboard data:', error);
        setError('El tablero encontro un problema al cargar. Revise los datos del dashboard o el servidor.');
      } finally {
        setLoading(false);
      }
    };

    fetchAllData();
  }, []);

  if (loading) {
    return (
      <div className="dashboard-loading">
        <div className="loader"></div>
        <p>Cargando Sistema de Gestión...</p>
        <style jsx>{`
            .dashboard-loading {
              height: 60vh;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              gap: 1rem;
              color: var(--color-text-dim);
            }
            .loader {
              width: 48px;
              height: 48px;
              border: 5px solid rgba(0, 102, 204, 0.1);
              border-bottom-color: var(--color-primary);
              border-radius: 50%;
              animation: rotation 1s linear infinite;
            }
            @keyframes rotation {
              0% { transform: rotate(0deg); }
              100% { transform: rotate(360deg); }
            }
        `}</style>
      </div>
    );
  }

  return (
  <div className="dashboard-v2 overflow-auto">
    {error && (
      <section className="dash-alert glass">
        <AlertCircle size={18} />
        <span style={{ color: '#FFFFFF', fontWeight: '500' }}>{error}</span>
      </section>
    )}

{/* Header Sección Compacto */}
      <header className="dash-header glass animate-fade-down">
        <div className="header-copy">
          <div className="header-badge-row">
            <span className="header-badge">Sistema de Gestion de la Calidad Educativa</span>
            <span className="header-code">[{data.center.code}]</span>
          </div>

          <div className="header-title-block">
            <h1 className="brand-gradient">
              {data.center.name}
            </h1>
            <p className="header-subtitle">
              Tablero ejecutivo con seguimiento estrategico, operativo y documental del centro.
            </p>
          </div>

          <div className="header-footer">
            <div className="header-divider"></div>
            <p className="header-footer-label">
              <Layout size={14} className="text-slate-400" />
              Panel Estratégico
            </p>
          </div>
        </div>

      </header>

      {/* Global Quality Index: Top Feature */}
      <section className="q-index-section animate-scale">
          <div className="q-index-card glass-premium">
              <div className="q-index-main">
                  <div className="q-gauge">
                      <div className="gauge-outer">
                          <svg viewBox="0 0 100 100">
                              <circle cx="50" cy="50" r="45" className="gauge-track" />
                              <circle cx="50" cy="50" r="45" className="gauge-fill" style={{ strokeDashoffset: 283 - (283 * data.qualityIndex) / 100 }} />
                          </svg>
                          <div className="gauge-content">
                              <span className="gauge-val">{data.qualityIndex}%</span>
                              <span className="gauge-lbl">Indice Global</span>
                          </div>
                      </div>
                  </div>
                  <div className="q-index-details">
                      <h3>Indice de Desempeno Global</h3>
                      <p>Nivel de cumplimiento consolidado basado en objetivos estrategicos y metas operativas del centro educativo.</p>
                      <div className="q-sub-stats">
                          <div className="q-sub-item">
                              <span className="q-sub-lbl">Avance Estrategico</span>
                              <span className="q-sub-val text-primary">
                                  {data.objectives.length > 0 ? Math.round(data.objectives.reduce((acc, obj) => acc + asNumber(obj.progress), 0) / data.objectives.length) : 0}%
                              </span>
                          </div>
                          <div className="q-sub-item">
                              <span className="q-sub-lbl">Desempeno Operativo</span>
                              <span className="q-sub-val text-success">
                                  {data.operScore}%
                              </span>
                          </div>
                      </div>
                  </div>
              </div>
          </div>
      </section>

      <div className="kpi-grid">
        <div className="kpi-card glass animate-scale">
          <div className="kpi-icon blue"><CheckSquare size={20} /></div>
          <div className="kpi-content">
            <span className="kpi-label">Mejora Continua</span>
            <div className="kpi-value">{data.stats.activeImprovements}</div>
            <span className="kpi-desc">Mejoras activas</span>
          </div>
        </div>
        <div className="kpi-card glass animate-scale delay-1">
          <div className="kpi-icon red"><FileCheck size={20} /></div>
          <div className="kpi-content">
            <span className="kpi-label">Documentación</span>
            <div className="kpi-value">{data.stats.validDocs}</div>
            <span className="kpi-desc">Doc. vigentes</span>
          </div>
        </div>
        <div className="kpi-card glass animate-scale delay-2">
          <div className="kpi-icon orange"><GraduationCap size={20} /></div>
          <div className="kpi-content">
            <span className="kpi-label">Formación</span>
            <div className="kpi-value">{data.trainingStats.totalHours} h</div>
            <span className="kpi-desc">{data.trainingStats.totalCourses} cursos</span>
          </div>
        </div>
        <div className="kpi-card glass animate-scale delay-3">
          <div className="kpi-icon green"><Activity size={20} /></div>
          <div className="kpi-content">
            <span className="kpi-label">Evaluación</span>
            <div className="kpi-value">{data.qualityIndex}%</div>
            <span className="kpi-desc">Indice Global</span>
          </div>
        </div>
      </div>

      {/* Middle Section: Objectives & Performance */}
      <section className="dashboard-section animate-fade-up">
        <div className="section-header">
            <Target size={22} className="text-primary" />
            <h3>Objetivos de Calidad</h3>
        </div>
        <div className="objectives-grid">
            {data.objectives.map((obj) => (
                <div key={obj.id} className="obj-card-v2 glass delay-1">
                    <div className="obj-card-header">
                        <span className="obj-id">#{obj.id}</span>
                        <span className={`status-dot ${asNumber(obj.progress) >= 70 ? 'success' : asNumber(obj.progress) >= 40 ? 'warning' : 'danger'}`}></span>
                    </div>
                    <p className="obj-text">{obj.title || obj.description}</p>
                    <div className="obj-footer">
                        <div className="progress-info">
                            <span className="lbl">Avance</span>
                            <span className="val">{asNumber(obj.progress)}%</span>
                        </div>
                        <div className="progress-bar-v2">
                            <div className="fill" style={{ width: `${asNumber(obj.progress)}%` }}></div>
                        </div>
                    </div>
                </div>
            ))}
            {data.objectives.length === 0 && <div className="as-empty">No hay objetivos definidos.</div>}
        </div>
      </section>
      {/* NEW: Strategic Quality Indicators Section */}
      <section className="dashboard-section animate-fade-up">
        <div className="section-header" style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => setShowStrategic(!showStrategic)}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {showStrategic ? <ChevronUp size={22} className="text-primary" /> : <ChevronDown size={22} className="text-primary" />}
              <h3>Indicadores Estrategicos de Calidad</h3>
            </div>
            <div className="section-badge operational">
                <span className="badge-text">{data.stats.totalStrategicIndicators} Indicadores</span>
                <span 
                  className={`perf-indicator ${data.strategicPerf >= 90 ? 'excellent' : data.strategicPerf >= 70 ? 'good' : data.strategicPerf >= 50 ? 'warning' : 'danger'}`}
                  style={{ color: '#FFFFFF', fontWeight: '600' }}
                >
                  {data.strategicPerf}% Rendimiento
                </span>
            </div>
        </div>
        {showStrategic && (
          <div className="indicators-table-card glass mt-4">
            <table className="indicator-table-v2 strategic-table">
              <thead>
                <tr>
                  <th className="text-left">Indicador</th>
                  <th className="text-left">Objetivo</th>
                  <th className="text-center">Frecuencia</th>
                  <th className="text-center">Responsable</th>
                  <th className="text-center">Avance</th>
                </tr>
              </thead>
              <tbody>
                {data.strategicIndicators.map((ind, idx) => {
                  const t = asNumber(ind.target);
                  const c = asNumber(ind.current_value);
                  const perf = safePercentage(ind.current_value, ind.target, ind.direction);
                  const perfColor = perf >= 90 ? '#059669' : perf >= 70 ? '#d97706' : '#dc2626';
                  const TrendIcon = ind.direction === 'up' ? TrendingUp : TrendingDown;

                  return (
                    <tr key={ind.id} className="animate-fade-in" style={{ animationDelay: `${idx * 0.05}s` }}>
                      <td className="text-left">
                        <div className="ind-name-main">{ind.name}</div>
                        <div className="strategic-subvalue">{c} / {t} {ind.unit}</div>
                      </td>
                      <td className="text-left">
                        <div className="strategic-objective-cell">{ind.objective_name}</div>
                      </td>
                      <td className="text-center">
                        <span className="frequency-badge">{ind.frequency}</span>
                      </td>
                      <td className="text-center">
                        <span className="responsible-badge">{ind.responsible}</span>
                      </td>
                      <td className="text-center">
                        <div className="strategic-progress-wrap">
                          <div className="perf-circle-container">
                            <PerformanceCircle
                              percentage={perf}
                              size={56}
                              strokeWidth={5}
                              color={perfColor}
                            />
                            <div className="perf-text">
                              <span className="perf-number" style={{ color: perfColor }}>{perf}%</span>
                              <TrendIcon size={14} color={perfColor} />
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {data.strategicIndicators.length === 0 && (
              <div className="strategic-empty-state">
                <Target size={48} className="empty-icon" />
                <h4>No hay indicadores estratégicos</h4>
                <p>Configure indicadores de calidad en sus objetivos estrategicos</p>
              </div>
            )}
          </div>
        )}
      </section>
      {/* NEW: Process Indicators Section */}
      <section className="dashboard-section animate-fade-up">
        <div className="section-header" style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => setShowOperational(!showOperational)}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {showOperational ? <ChevronUp size={22} className="text-primary" /> : <ChevronDown size={22} className="text-primary" />}
              <h3>Indicadores Operativos de Proceso</h3>
            </div>
            <div className="section-badge operational">
                <span className="badge-text">{data.stats.totalIndicators} Indicadores</span>
                <span 
                  className={`perf-indicator ${data.operScore >= 90 ? 'excellent' : data.operScore >= 70 ? 'good' : data.operScore >= 50 ? 'warning' : 'danger'}`}
                  style={{ color: '#FFFFFF', fontWeight: '600' }}
                >
                  {data.operScore}% Rendimiento
                </span>
            </div>
        </div>
        {showOperational && (
          <div className="indicators-table-card glass mt-4">
              <table className="indicator-table-v2">
                  <thead>
                      <tr>
                          <th className="text-left">Indicador</th>
                          <th className="text-left">Proceso</th>
                          <th className="text-center">Tendencia</th>
                          <th className="text-center">Desempeno</th>
                      </tr>
                  </thead>
                  <tbody>
                      {data.allIndicators.map((ind, idx) => (
                          <tr key={idx} className="animate-fade-in" style={{ animationDelay: `${idx * 0.05}s` }}>
                              <td className="text-left">
                                  <div className="ind-name-main">{ind.name}</div>
                              </td>
                              <td><span className="p-badge">{ind.processName}</span></td>
                              <td className="text-center">
                                  <SparkLine history={ind.history} direction={ind.direction} />
                              </td>
                              <td className="text-center">
                                  {(() => {
                                      const perf = safePercentage(ind.current, ind.target, ind.direction);
                                      return (
                                          <div className="perf-badge" style={{ background: perf >= 90 ? 'rgba(16, 185, 129, 0.1)' : perf >= 70 ? 'rgba(245, 158, 11, 0.1)' : 'rgba(239, 68, 68, 0.1)', color: perf >= 90 ? '#059669' : perf >= 70 ? '#d97706' : '#dc2626' }}>
                                              {perf >= 90 ? <TrendingUp size={12} /> : <AlertCircle size={12} />}
                                              {perf}%
                                          </div>
                                      );
                                  })()}
                              </td>
                          </tr>
                      ))}
                  </tbody>
              </table>
              {data.allIndicators.length === 0 && <div className="as-empty">No hay indicadores registrados.</div>}
          </div>
        )}
      </section>

      {(data.center.organigramImage || data.center.processMapImage) && (
        <section className="dashboard-section animate-fade-up">
          <div className="section-header">
            <LayoutDashboard size={22} className="text-primary" />
            <h3>Visuales Institucionales</h3>
          </div>
          <div className="visual-assets-buttons">
            {data.center.organigramImage && (
              <button
                className="visual-action-btn glass"
                onClick={() => setAssetPreview({ isOpen: true, title: 'Organigrama', image: data.center.organigramImage })}
              >
                <Image size={20} className="text-primary" />
                <span style={{ fontWeight: '600' }}>Ver Organigrama Institucional</span>
                <ChevronRight size={16} className="text-slate-400" style={{ marginLeft: 'auto' }} />
              </button>
            )}

            {data.center.processMapImage && (
              <button
                className="visual-action-btn glass"
                onClick={() => setAssetPreview({ isOpen: true, title: 'Mapa de Procesos', image: data.center.processMapImage })}
              >
                <Layout size={20} className="text-primary" />
                <span style={{ fontWeight: '600' }}>Ver Mapa de Procesos</span>
                <ChevronRight size={16} className="text-slate-400" style={{ marginLeft: 'auto' }} />
              </button>
            )}
          </div>
        </section>
      )}

      <Modal
        isOpen={assetPreview.isOpen}
        onClose={() => setAssetPreview({ isOpen: false, title: '', image: '' })}
        title={assetPreview.title}
      >
        <div className="asset-preview-modal">
          {assetPreview.image ? (
            <img src={assetPreview.image} alt={assetPreview.title} className="asset-preview-img" />
          ) : null}
        </div>
      </Modal>

      <style jsx>{`
        .dashboard-v2 {
          display: flex;
          flex-direction: column;
          gap: 2.5rem;
          

        .dash-alert {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          padding: 1rem 1.25rem;
          border-radius: 14px;
          background: rgba(245, 158, 11, 0.08);
          color: #b45309;
          border: 1px solid rgba(245, 158, 11, 0.18);
        }

        /* Header */
        .dash-header {
          display: flex;
          justify-content: space-between;
          align-items: stretch;
          gap: 1.5rem;
          padding: 2rem;
          border-radius: 24px;
          background: rgba(255, 255, 255, 0.65);
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
          border: 1px solid rgba(0, 0, 0, 0.05);
          box-shadow: 0 10px 40px rgba(0, 0, 0, 0.03);
        }
        .header-copy { display: flex; flex-direction: column; justify-content: center; min-width: 0; }
        .header-badge-row { display: flex; align-items: center; gap: 0.7rem; flex-wrap: wrap; margin-bottom: 0.55rem; }
        .header-badge {
          background: rgba(219, 234, 254, 0.92);
          color: #1d4ed8;
          border: 1px solid rgba(96, 165, 250, 0.28);
          padding: 0.28rem 0.7rem;
          border-radius: 999px;
          font-size: 0.64rem;
          font-weight: 800;
          letter-spacing: 0.12em;
          text-transform: uppercase;
        }
        .header-code {
          color: #64748b;
          font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
          font-size: 0.82rem;
          font-weight: 700;
        }
        .header-title-block { max-width: 780px; }
        .badge-premium {
          background: var(--color-primary-light); color: var(--color-primary);
          padding: 0.3rem 0.8rem; border-radius: 20px;
          font-size: 0.75rem; font-weight: 700; margin-bottom: 0.6rem; display: inline-block;
        }
        .dash-header h1 { font-size: 2.2rem; font-weight: 800; color: var(--color-text); }
        .header-subtitle {
          color: var(--color-text-dim);
          font-size: 0.92rem;
          line-height: 1.5;
          margin-top: 0.3rem;
          max-width: 680px;
        }
        .header-footer { display: flex; align-items: center; gap: 0.75rem; margin-top: 0.95rem; }
        .header-divider {
          width: 40px;
          height: 1px;
          background: linear-gradient(90deg, rgba(148,163,184,0.65), rgba(148,163,184,0.1));
        }
        .header-footer-label {
          color: #64748b;
          display: inline-flex;
          align-items: center;
          gap: 0.42rem;
          font-size: 0.78rem;
          font-weight: 700;
          font-style: italic;
          margin: 0;
        }
        
        /* Quality Index Section */
        .q-index-card {
            padding: 2.5rem; 
            border-radius: 24px;
            background: rgba(255, 255, 255, 0.65);
            backdrop-filter: blur(20px);
            -webkit-backdrop-filter: blur(20px);
            border: 1px solid rgba(0, 0, 0, 0.05);
            box-shadow: 0 10px 40px rgba(0, 0, 0, 0.03);
        }
        .q-index-main { display: flex; align-items: center; gap: 3rem; }
        @media (max-width: 768px) { .q-index-main { flex-direction: column; text-align: center; gap: 1.5rem; } }
        
        .q-gauge { position: relative; width: 180px; height: 180px; }
        .gauge-outer svg { width: 100%; height: 100%; transform: rotate(-90deg); }
        .gauge-track { fill: none; stroke: rgba(0,0,0,0.05); stroke-width: 8; }
        .gauge-fill {
            fill: none; stroke: var(--color-primary); stroke-width: 8;
            stroke-dasharray: 283; stroke-linecap: round; transition: stroke-dashoffset 1.5s ease-out;
        }
        .gauge-content {
            position: absolute; top: 0; left: 0; width: 100%; height: 100%;
            display: flex; flex-direction: column; align-items: center; justify-content: center;
        }
        .gauge-val { font-size: 2.5rem; font-weight: 900; color: var(--color-primary); line-height: 1; }
        .gauge-lbl { font-size: 0.75rem; font-weight: 700; color: var(--color-text-dim); text-transform: uppercase; margin-top: 4px; }

        .q-index-details h3 { font-size: 1.5rem; font-weight: 800; margin-bottom: 0.8rem; }
        .q-index-details p { color: var(--color-text-dim); max-width: 500px; margin-bottom: 1.5rem; line-height: 1.6; }
        
        .q-sub-stats { display: flex; gap: 2rem; }
        .q-sub-item { display: flex; flex-direction: column; gap: 0.2rem; }
        .q-sub-lbl { font-size: 0.75rem; font-weight: 700; color: var(--color-text-dim); text-transform: uppercase; }
        .q-sub-val { font-size: 1.4rem; font-weight: 800; }

        .visual-assets-buttons {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
          gap: 1rem;
        }
        .visual-action-btn {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          padding: 1.25rem 1.5rem;
          border-radius: 16px;
          text-align: left;
          background: rgba(255, 255, 255, 0.7);
          border: 1px solid rgba(0, 0, 0, 0.05);
          cursor: pointer;
          transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
          color: var(--color-text);
          box-shadow: 0 4px 15px rgba(0, 0, 0, 0.02);
        }
        .visual-action-btn:hover {
          transform: translateY(-2px);
          box-shadow: 0 8px 25px rgba(0, 0, 0, 0.06);
          background: #ffffff;
          border-color: rgba(0, 113, 227, 0.15);
        }
        .visual-asset-frame {
          height: 450px;
          border-radius: 14px;
          overflow: hidden;
          border: 1px solid rgba(226,232,240,0.95);
          background: linear-gradient(180deg, #ffffff, #f8fafc);
        }
        .visual-asset-img {
          width: 100%;
          height: 100%;
          object-fit: contain;
          display: block;
        }
        .asset-preview-modal { display: flex; justify-content: center; }
        .asset-preview-img {
          width: 100%;
          max-height: 68vh;
          object-fit: contain;
          border-radius: 10px;
          border: 1px solid rgba(226,232,240,0.95);
          background: white;
        }

        @media (max-width: 980px) {
          .dash-header { flex-direction: column; }
        }
        @media (max-width: 720px) {
          .dash-header h1 { font-size: 1.8rem; }
        }

        /* KPI Grid */
        .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1.5rem; }
        @media (max-width: 1200px) { .kpi-grid { grid-template-columns: repeat(2, 1fr); } }
        @media (max-width: 600px) { .kpi-grid { grid-template-columns: 1fr; } }
        .kpi-card { padding: 1rem; border-radius: 18px; display: flex; gap: 1.2rem; align-items: center; }
        .kpi-icon {
          width: 48px; height: 48px; border-radius: 12px;
          display: flex; align-items: center; justify-content: center;
        }
        .kpi-icon.blue { background: rgba(0, 122, 255, 0.12); color: #007AFF; }
        .kpi-icon.red { background: rgba(255, 59, 48, 0.12); color: #FF3B30; }
        .kpi-icon.orange { background: rgba(255, 149, 0, 0.12); color: #FF9500; }
        .kpi-icon.green { background: rgba(52, 199, 89, 0.12); color: #34C759; }
        
        .kpi-content { flex: 1; }
        .kpi-label { font-size: 0.8rem; font-weight: 600; color: var(--color-text-dim); margin-bottom: 0.2rem; display: block; }
        .kpi-value-row { display: flex; justify-content: space-between; align-items: baseline; }
        .kpi-value { font-size: 1.5rem; font-weight: 800; }
        .kpi-value.secondary { font-size: 1.25rem; }
        .kpi-desc, .kpi-trend { font-size: 0.75rem; font-weight: 600; }
        .kpi-dual { display: grid; grid-template-columns: 1fr 1fr; gap: 0.9rem; margin-top: 0.55rem; }
        .kpi-metric {
          display: flex;
          flex-direction: column;
          gap: 0.15rem;
          padding: 0.55rem 0.7rem;
          border-radius: 12px;
          background: rgba(248,250,252,0.9);
          border: 1px solid rgba(226,232,240,0.9);
        }

        /* Sections */
        .dashboard-section { margin-top: 1rem; }
        .section-header { display: flex; align-items: center; gap: 0.8rem; margin-bottom: 1.5rem; }
        .section-header h3 { font-size: 1.2rem; font-weight: 800; margin: 0; }

        .section-badge { margin-left: auto; display: flex; align-items: center; gap: 0.8rem; }
        .section-badge.strategic { background: linear-gradient(135deg, #7c3aed, #a855f7); color: white; padding: 0.4rem 1rem; border-radius: 20px; font-size: 0.75rem; font-weight: 700; }
        .badge-text { opacity: 0.9; }
        .perf-indicator { padding: 0.2rem 0.6rem; border-radius: 12px; font-size: 0.7rem; font-weight: 800; }
        .perf-indicator.excellent { background: rgba(255,255,255,0.2); color: #10b981; }
        .perf-indicator.good { background: rgba(255,255,255,0.2); color: #059669; }
        .perf-indicator.warning { background: rgba(255,255,255,0.2); color: #d97706; }
        .perf-indicator.danger { background: rgba(255,255,255,0.2); color: #fecaca; }
        .section-badge.operational { background: linear-gradient(135deg, #059669, #10b981); color: white; padding: 0.4rem 1rem; border-radius: 20px; font-size: 0.75rem; font-weight: 700; }

        /* Strategic Indicators Table */
        .strategic-table th:nth-child(1) { width: 24%; }
        .strategic-table th:nth-child(2) { width: 28%; }
        .strategic-table th:nth-child(3) { width: 14%; }
        .strategic-table th:nth-child(4) { width: 18%; }
        .strategic-table th:nth-child(5) { width: 16%; }
        .strategic-subvalue {
          font-size: 0.78rem;
          color: var(--color-text-dim);
          font-weight: 600;
          margin-top: 0.25rem;
        }
        .strategic-objective-cell {
          font-size: 0.88rem;
          color: var(--color-text);
          line-height: 1.45;
        }
        .strategic-progress-wrap {
          display: flex;
          justify-content: center;
          align-items: center;
          min-width: 72px;
        }
        .perf-circle-container { position: relative; display: flex; align-items: center; justify-content: center; }
        .perf-text { position: absolute; display: flex; flex-direction: column; align-items: center; gap: 1px; top: 50%; left: 50%; transform: translate(-50%, -50%); }
        .perf-number { font-size: 0.75rem; font-weight: 800; }

        .frequency-badge, .responsible-badge { font-size: 0.65rem; padding: 0.25rem 0.6rem; border-radius: 8px; font-weight: 700; }
        .frequency-badge { background: rgba(0, 122, 255, 0.1); color: #007AFF; }
        .responsible-badge { background: rgba(59, 130, 246, 0.1); color: #3b82f6; }

        .strategic-empty-state { grid-column: 1 / -1; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 3rem 2rem; text-align: center; color: var(--color-text-dim); }
        .strategic-empty-state .empty-icon { opacity: 0.5; margin-bottom: 1rem; color: #7c3aed; }
        .strategic-empty-state h4 { font-size: 1.1rem; font-weight: 700; margin: 0 0 0.5rem 0; color: var(--color-text); }
        .strategic-empty-state p { font-size: 0.9rem; margin: 0; max-width: 300px; }

        /* Enhanced visual quality */
        .indicators-table-card, .obj-card-v2 { 
            backdrop-filter: blur(10px); 
            -webkit-backdrop-filter: blur(10px);
        }
        
        svg { 
            shape-rendering: geometricPrecision; 
            text-rendering: geometricPrecision;
        }
        
        .perf-circle-container svg {
            transition: all 0.3s ease;
        }
        
        .strategic-table tr:hover .perf-circle-container svg {
            transform: scale(1.05);
        }

        /* Objectives Grid */
        .objectives-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 1.5rem; }
        .obj-card-v2 { padding: 1.5rem; border-radius: 20px; display: flex; flex-direction: column; gap: 1rem; }
        .obj-card-header { display: flex; justify-content: space-between; align-items: center; }
        .obj-id { font-size: 0.75rem; font-weight: 800; color: var(--color-text-dim); opacity: 0.6; }
        .status-dot { width: 8px; height: 8px; border-radius: 50%; }
        .status-dot.success { background: #10b981; box-shadow: 0 0 8px #10b981; }
        .status-dot.warning { background: #f59e0b; box-shadow: 0 0 8px #f59e0b; }
        .status-dot.danger { background: #ef4444; box-shadow: 0 0 8px #ef4444; }
        
        .obj-text { font-size: 0.95rem; font-weight: 600; line-height: 1.5; min-height: 3rem; }
        .progress-info { display: flex; justify-content: space-between; font-size: 0.8rem; margin-bottom: 0.4rem; }
        .progress-info .lbl { color: var(--color-text-dim); }
        .progress-info .val { font-weight: 800; color: var(--color-primary); }
        
        .progress-bar-v2 { height: 6px; background: rgba(0,0,0,0.05); border-radius: 10px; overflow: hidden; }
        .progress-bar-v2 .fill { height: 100%; background: var(--color-primary); border-radius: 10px; }

        /* Indicators Table */
        .indicators-table-card { border-radius: 20px; overflow: hidden; border: 1px solid rgba(0,0,0,0.05); background: white; }
        .indicator-table-v2 { width: 100%; border-collapse: collapse; }
        .indicator-table-v2 th { background: rgba(0,0,0,0.02); padding: 1.25rem 1.5rem; text-align: left; font-size: 0.75rem; font-weight: 800; color: var(--color-text-dim); text-transform: uppercase; letter-spacing: 0.05em; }
        .indicator-table-v2 td { padding: 1.25rem 1.5rem; border-bottom: 1px solid rgba(0,0,0,0.03); vertical-align: middle; }
        .indicator-table-v2 tr:last-child td { border-bottom: none; }
        
        .ind-name-main { font-weight: 700; font-size: 0.95rem; color: var(--color-text); }
        .p-badge { font-size: 0.7rem; background: var(--color-primary-light); color: var(--color-primary); padding: 0.25rem 0.75rem; border-radius: 8px; font-weight: 700; }
        
        .perf-badge { display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.4rem 0.8rem; border-radius: 25px; font-size: 0.8rem; font-weight: 800; }

        /* Risks */
        .bottom-grid { margin-top: 1rem; }
        .risk-list-dash { display: grid; grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); gap: 1.5rem; padding: 0.5rem 0; }
        .risk-item-new { display: flex; gap: 1.2rem; align-items: center; padding: 1.5rem; border-radius: 20px; border: 1px solid rgba(0,0,0,0.04); background: white; transition: all 0.3s ease; }
        .risk-item-new:hover { transform: translateY(-3px); box-shadow: 0 8px 20px rgba(0,0,0,0.05); }
        .risk-badge { width: 48px; height: 48px; border-radius: 14px; display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 1.1rem; flex-shrink: 0; }
        .risk-content { flex: 1; min-width: 0; }
        .risk-content strong { display: block; font-size: 1rem; margin-bottom: 0.4rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .risk-meta { display: flex; gap: 0.8rem; font-size: 0.8rem; color: var(--color-text-dim); align-items: center; }

        .as-empty { padding: 4rem; text-align: center; color: var(--color-text-dim); grid-column: 1 / -1; font-style: italic; opacity: 0.7; }

        .animate-fade-in { animation: fadeIn 0.5s ease-out forwards; opacity: 0; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        
        .animate-scale { animation: scaleIn 0.5s ease-out backwards; }
        @keyframes scaleIn { from { transform: scale(0.98); opacity: 0; } to { transform: scale(1); opacity: 1; } }
        .animate-fade-up { animation: fadeUp 0.6s ease-out backwards; }
        @keyframes fadeUp { from { transform: translateY(20px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        .animate-slide-up { animation: slideUp 0.5s ease-out backwards; }
        @keyframes slideUp { from { transform: translateY(15px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
      `}</style>
    </div>
  );
};

export default Dashboard;
