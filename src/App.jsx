import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './modules/Dashboard';
import Strategy from './modules/Strategy';
import Processes from './modules/Processes';
import Improvement from './modules/Improvement';
import Docs from './modules/Docs';
import Settings from './modules/Settings';
import Evaluacion from './modules/Evaluacion';
import Training from './modules/Training';
import Login from './modules/Login';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { SocketProvider } from './context/SocketContext';

const AppContent = () => {
  const { user, authLoading } = useAuth();

  if (authLoading) return null;
  if (!user) return <Login />;

  return (
    <SocketProvider>
      <Layout>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/estrategia" element={<Strategy />} />
          <Route path="/procesos" element={<Processes />} />
          <Route path="/mejora" element={<Improvement />} />
          <Route path="/evaluacion" element={<Evaluacion />} />
          <Route path="/formacion" element={<Training />} />
          <Route path="/docs" element={<Docs />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </Layout>
    </SocketProvider>
  );
};

function App() {
  return (
    <Router>
      <ThemeProvider>
        <AuthProvider>
          <AppContent />
        </AuthProvider>
      </ThemeProvider>
    </Router>
  );
}

export default App;
