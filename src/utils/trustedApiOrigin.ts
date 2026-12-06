export const isTrustedApiRequest = (
  requestUrl: string | undefined,
  requestBaseUrl: string | undefined,
  trustedBaseUrl: string,
  pageOrigin: string,
): boolean => {
  try {
    const trustedOrigin = new URL(trustedBaseUrl, pageOrigin).origin
    const resolvedBase = new URL(requestBaseUrl || trustedBaseUrl, pageOrigin)
    const requestOrigin = new URL(requestUrl || '', resolvedBase).origin
    return requestOrigin === trustedOrigin
  } catch {
    return false
  }
}
