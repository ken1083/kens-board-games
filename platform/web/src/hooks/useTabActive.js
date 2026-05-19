import { useEffect, useState } from 'react';
import { isInactiveTabActive, subscribeInactiveTab } from '@services/socket';

/**
 * useTabActive — returns `true` while this tab owns the active server-side
 * session, `false` after a newer tab has taken over (SESSION_TAKEOVER).
 * Components mount the InactiveTabOverlay when this returns `false`.
 */
export function useTabActive() {
  const [active, setActive] = useState(() => !isInactiveTabActive());
  useEffect(() => subscribeInactiveTab((inactive) => setActive(!inactive)), []);
  return active;
}
