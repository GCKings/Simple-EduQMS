import React, { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';

const SocketContext = createContext();

export const useSocket = () => useContext(SocketContext);

export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    // Determine socket URL based on environment
    const isDevVite = window.location.port === '5173';
    const socketUrl = isDevVite 
      ? 'http://localhost:3001' 
      : window.location.origin;

    console.log('[WS] Conectando a:', socketUrl);
    const newSocket = io(socketUrl, {
      transports: ['websocket'],
      upgrade: false,
      withCredentials: true
    });

    setSocket(newSocket);

    newSocket.on('connect', () => {
      console.log('[WS] Conectado exitosamente');
    });

    newSocket.on('connect_error', (err) => {
      console.error('[WS] Error de conexión:', err);
    });

    return () => newSocket.close();
  }, []);

  return (
    <SocketContext.Provider value={socket}>
      {children}
    </SocketContext.Provider>
  );
};
