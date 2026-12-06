import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'
import type { ManagedServer } from '../types/api'
import { apiService } from '../services/api'
import { getServerConnection } from '../config/serverConnection'
import { useAuth } from './AuthContext'

interface ServerContextType {
  servers: ManagedServer[]
  activeServer: ManagedServer
  refreshServerStatus: (id: string) => Promise<boolean>
}

const ServerContext = createContext<ServerContextType | undefined>(undefined)

const deployedServer: ManagedServer = {
  id: 'current-instance',
  name: 'Instance Ultimate Odycer',
  url: '/api',
  status: 'unknown',
}

export const ServerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuth()
  const [activeServer, setActiveServer] = useState<ManagedServer>(() => {
    const selected = getServerConnection()
    const host = selected.host.includes(':') ? `[${selected.host}]` : selected.host
    return { ...deployedServer, url: `${selected.protocol}://${host}:${selected.port}` }
  })
  const pendingRefresh = useRef<Promise<boolean> | null>(null)

  const refreshServerStatus = useCallback((id: string): Promise<boolean> => {
    if (id !== activeServer.id) return Promise.resolve(false)
    if (pendingRefresh.current) return pendingRefresh.current

    pendingRefresh.current = apiService.getServerStatus().then((status) => {
      const confirmed = status?.status === 'online' || status?.status === 'offline' ||
        status?.status === 'starting' || status?.status === 'stopping'

      setActiveServer((current) => ({
        ...current,
        status: confirmed ? status.status : 'unknown',
        player_count: confirmed ? status.player_count : undefined,
        version: confirmed ? status.version : undefined,
      }))
      return confirmed
    }, () => {
      setActiveServer((current) => ({
        ...current, status: 'unknown', player_count: undefined, version: undefined,
      }))
      return false
    }).finally(() => {
      pendingRefresh.current = null
    })
    return pendingRefresh.current
  }, [activeServer.id])

  useEffect(() => {
    if (!isAuthenticated) return
    const refresh = () => {
      void refreshServerStatus(activeServer.id)
    }
    refresh()
    const timer = setInterval(refresh, 15000)
    return () => clearInterval(timer)
  }, [isAuthenticated, activeServer.id, refreshServerStatus])

  return (
    <ServerContext.Provider
      value={{ servers: [activeServer], activeServer, refreshServerStatus }}
    >
      {children}
    </ServerContext.Provider>
  )
}

const defaultServerContext: ServerContextType = {
  servers: [deployedServer],
  activeServer: deployedServer,
  refreshServerStatus: async () => false,
}

// eslint-disable-next-line react-refresh/only-export-components -- Provider and its context hook form one public module.
export const useServer = (): ServerContextType => {
  const context = useContext(ServerContext)
  if (context === undefined) {
    console.warn('useServer hook called outside ServerProvider or during HMR reload. Using fallback context.')
    return defaultServerContext
  }
  return context
}
