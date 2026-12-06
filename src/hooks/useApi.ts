import { serverFetch } from "../config/serverConnection";
import { useState, useCallback } from 'react'
import { API_BASE_URL } from '../config/runtime.config'

interface UseApiReturn {
  apiCall: <T = unknown>(endpoint: string, method?: 'GET' | 'POST' | 'PUT' | 'DELETE', data?: unknown) => Promise<T>
  loading: boolean
  error: string | null
}

export function useApi(): UseApiReturn {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const apiCall = useCallback(async <T = unknown>(
    endpoint: string,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
    data?: unknown
  ): Promise<T> => {
    setLoading(true)
    setError(null)

    try {
      const headers: HeadersInit = {
        'Content-Type': 'application/json',
      }

      // Add authorization token if available
      const token = localStorage.getItem('admin_token')
      if (token) {
        headers.Authorization = `Bearer ${token}`
      }

      const config: RequestInit = {
        method,
        headers,
      }

      if (data && (method === 'POST' || method === 'PUT')) {
        config.body = JSON.stringify(data)
      }

      const response = await serverFetch(`${API_BASE_URL}${endpoint}`, config)

      let responseData: unknown = null
      const contentType = response.headers.get('content-type')
      if (contentType && contentType.includes('application/json')) {
        responseData = await response.json()
      }

      if (!response.ok) {
        const responseError =
          responseData && typeof responseData === 'object'
            ? (responseData as { error?: unknown }).error
            : undefined
        const errorMessage =
          typeof responseError === 'string'
            ? responseError
            : `HTTP ${response.status}: ${response.statusText}`
        throw new Error(errorMessage)
      }

      return responseData as T
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Une erreur inconnue est survenue'
      setError(errorMessage)
      throw err
    } finally {
      setLoading(false)
    }
  }, [])

  return {
    apiCall,
    loading,
    error,
  }
}
