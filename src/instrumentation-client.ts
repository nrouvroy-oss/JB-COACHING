// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: "https://b0d7a42d9c975bf6ad0207ffcbf91cad@o4512123064025088.ingest.de.sentry.io/4512123114618960",

  // Désactiver Sentry en développement — alertes uniquement en production
  enabled: process.env.NODE_ENV === 'production',

  tracesSampleRate: 1,

  // Filtrer les erreurs de bruit (navigation iOS, extensions navigateur)
  beforeSend(event) {
    const msg = event.exception?.values?.[0]?.value ?? ''
    if (msg.includes('AbortError') || msg.includes('The operation was aborted')) return null
    if (msg.includes('ResizeObserver loop')) return null
    if (msg.includes('network error') || msg.includes('Failed to fetch') || msg.includes('Load failed')) return null
    return event
  },

  dataCollection: {
    // To disable sending user data and HTTP bodies, uncomment the lines below. For more info visit:
    // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/options/#dataCollection
    // userInfo: false,
    // httpBodies: [],
  },
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
