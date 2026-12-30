import { useEffect, useState } from 'react';

import { getAccentVoices } from '../utils/speech';

/** Cihazda hem en-US hem en-GB sesi varsa true: aksan butonu yalnızca o zaman gösterilir. */
export function useCanToggleAccent(): boolean {
  const [canToggle, setCanToggle] = useState(false);

  useEffect(() => {
    let isMounted = true;
    getAccentVoices().then((voices) => {
      if (isMounted) setCanToggle(!!voices['en-US'] && !!voices['en-GB']);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  return canToggle;
}
