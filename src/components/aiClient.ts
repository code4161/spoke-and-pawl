import { AiConnect } from '@tensorpass/aiconnect';

export const aiClient = () => new AiConnect({ siteKey: process.env.NEXT_PUBLIC_TENSORPASS_SITE_KEY, signInCallback: '/aiconnect/callback' });
