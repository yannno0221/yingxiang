const CERTIFICATE_REVOCATION_ERROR = /(?:net::)?ERR_CERT_REVOKED|certificate(?:\s+has\s+been)?\s+revoked/i;

/**
 * A Chromium TLS revocation failure happens before an HTTP request reaches the
 * provider. Refresh idle pooled sockets and try one new handshake; certificate
 * verification remains enabled, so a genuinely revoked certificate still
 * fails and is reported to the caller.
 */
async function fetchWithFreshConnectionOnRevocation(fetchRequest, options = {}) {
  try {
    return await fetchRequest();
  } catch (error) {
    const message = String(error?.message || error || '');
    if (
      !CERTIFICATE_REVOCATION_ERROR.test(message) ||
      typeof options.closeAllConnections !== 'function' ||
      (typeof options.canReset === 'function' && !options.canReset())
    ) {
      throw error;
    }

    options.closeAllConnections();
    return fetchRequest();
  }
}

/**
 * On resume or a long window-focus gap, discard idle Chromium keep-alive
 * connections. Never interrupt an in-flight generation/chat request.
 */
function installIdleNetworkRecovery({ app, powerMonitor, session, hasActiveRequests, idleThresholdMs = 60_000 }) {
  let unfocusedAt = null;
  const refreshIfIdle = () => {
    if (hasActiveRequests()) return false;
    try {
      session.defaultSession.closeAllConnections();
      return true;
    } catch {
      return false;
    }
  };

  app.on('browser-window-focus', () => {
    if (unfocusedAt === null) return;
    const idleFor = Date.now() - unfocusedAt;
    unfocusedAt = null;
    if (idleFor >= idleThresholdMs) refreshIfIdle();
  });
  app.on('browser-window-blur', () => {
    if (unfocusedAt === null) unfocusedAt = Date.now();
  });
  powerMonitor.on('resume', refreshIfIdle);

  return refreshIfIdle;
}

module.exports = { fetchWithFreshConnectionOnRevocation, installIdleNetworkRecovery };
